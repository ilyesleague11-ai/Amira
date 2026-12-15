import functools
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path
import sys


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import serve


class ServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        handler = functools.partial(serve.Handler, directory=str(ROOT))
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base_url = f"http://127.0.0.1:{cls.server.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=2)

    def assert_not_found(self, path):
        try:
            urllib.request.urlopen(self.base_url + path)
        except urllib.error.HTTPError as error:
            error.close()
            self.assertEqual(error.code, 404)
        else:
            self.fail(f"{path} should return HTTP 404")

    def test_homepage_is_served_with_security_header(self):
        with urllib.request.urlopen(self.base_url + "/") as response:
            self.assertEqual(response.status, 200)
            self.assertEqual(response.headers.get("X-Content-Type-Options"), "nosniff")

    def test_hidden_paths_are_not_served(self):
        for path in ("/.git/config", "/%2egit/config", "/.github/"):
            with self.subTest(path=path):
                self.assert_not_found(path)

    def test_directory_listings_are_disabled(self):
        self.assert_not_found("/audio/")

    def test_range_requests_return_partial_content(self):
        request = urllib.request.Request(
            self.base_url + "/audio/Professional%20-%20The%20Weeknd.mp3",
            headers={"Range": "bytes=0-31"},
        )
        with urllib.request.urlopen(request) as response:
            self.assertEqual(response.status, 206)
            self.assertEqual(len(response.read()), 32)
            self.assertTrue(response.headers["Content-Range"].startswith("bytes 0-31/"))


if __name__ == "__main__":
    unittest.main()
