import os
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Create a JPEG thumbnail from a local JPEG or a video poster frame."

    def add_arguments(self, parser):
        parser.add_argument("source", type=Path)
        parser.add_argument("destination", type=Path)
        parser.add_argument("--video", action="store_true")
        parser.add_argument("--max-edge", type=int, default=960)

    def handle(self, source, destination, video, max_edge, **options):
        source = source.resolve()
        destination = destination.absolute()
        if not source.is_file() or not destination.parent.is_dir():
            raise CommandError("Source file or destination directory missing.")
        if not 64 <= max_edge <= 2048:
            raise CommandError("Max edge must be between 64 and 2048.")
        if destination.exists() or destination.is_symlink():
            raise CommandError("Destination already exists.")

        try:
            with TemporaryDirectory(dir=destination.parent) as temp:
                preview = Path(temp, "preview.jpg")
                if video:
                    frame = Path(temp, "frame.jpg")
                    self.run_tool([
                        "ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin",
                        "-protocol_whitelist", "file",
                        "-i", str(source), "-map", "0:V:0", "-frames:v", "1",
                        "-vf", "scale=w='min(iw,2048)':h='min(ih,2048)':force_original_aspect_ratio=decrease",
                        str(frame),
                    ])
                    source = frame
                executable = os.environ.get("SPORTY_JPEG_PREVIEW", "sporty-jpeg-preview")
                self.run_tool([executable, str(source), str(preview), str(max_edge)])
                os.link(preview, destination)
        except (OSError, subprocess.SubprocessError) as error:
            raise CommandError(f"Media preview failed: {error}") from error

    def run_tool(self, args):
        result = subprocess.run(args, capture_output=True, text=True, timeout=30)
        if result.returncode:
            raise CommandError(result.stderr.strip() or f"{args[0]} failed.")
