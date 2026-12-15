"""Create browser-compatible MP3 copies without changing the source files."""
import json
import shutil
import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parent
AUDIO_DIR = ROOT / "audio"
OUTPUT_DIR = AUDIO_DIR / "mp3"
SUPPORTED_EXTENSIONS = {".mp3", ".m4a", ".mp4", ".aac", ".wav", ".ogg", ".flac"}


def main():
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise SystemExit("FFmpeg was not found on PATH. Install FFmpeg, then rerun this script.")

    sources = sorted(
        (path for path in AUDIO_DIR.iterdir()
         if path.is_file() and path.suffix.lower() in SUPPORTED_EXTENSIONS),
        key=lambda path: path.name.casefold(),
    )
    if not sources:
        raise SystemExit(f"No supported audio files found in {AUDIO_DIR}")

    output_names = [f"{source.stem}.mp3" for source in sources]
    if len({name.casefold() for name in output_names}) != len(output_names):
        raise SystemExit("Two source files would produce the same MP3 filename.")

    OUTPUT_DIR.mkdir(exist_ok=True)
    for source, output_name in zip(sources, output_names):
        output = OUTPUT_DIR / output_name
        if source.suffix.lower() == ".mp3":
            shutil.copy2(source, output)
            continue

        temporary = output.with_name(output.stem + ".partial.mp3")
        try:
            subprocess.run(
                [
                    ffmpeg, "-y", "-nostdin", "-hide_banner", "-loglevel", "error",
                    "-i", str(source), "-map", "0:a:0", "-map_metadata", "0",
                    "-vn", "-c:a", "libmp3lame", "-q:a", "2",
                    "-id3v2_version", "3", str(temporary),
                ],
                check=True,
            )
            temporary.replace(output)
        except subprocess.CalledProcessError as error:
            raise SystemExit(f"FFmpeg failed for {source.name} (exit {error.returncode}).") from error
        finally:
            if temporary.exists():
                temporary.unlink()

    manifest = [f"{name}" for name in output_names]
    (OUTPUT_DIR / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Prepared {len(manifest)} MP3 copies in {OUTPUT_DIR}")


if __name__ == "__main__":
    main()
