
#!/usr/bin/env python3
"""Generate and upload thumbnails only. Never upload original photos."""

import argparse
import io
import os
import sys
from pathlib import Path

from PIL import Image, ImageOps
from supabase import create_client

EXTS = {
    '.jpg', '.jpeg', '.png', '.webp',
    '.gif', '.tif', '.tiff', '.heic', '.heif'
}


def main():
    p = argparse.ArgumentParser(
        description="Upload family photo thumbnails only"
    )

    p.add_argument("folder", help="Original photos folder")
    p.add_argument(
        "--album",
        default="Family Photos",
        help="Fallback album name"
    )
    p.add_argument("--max-size", type=int, default=1200)
    p.add_argument("--quality", type=int, default=82)
    p.add_argument("--thumbnail-dir", required=True)

    a = p.parse_args()

    url = os.getenv("SUPABASE_URL")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

    if not url or not key:
        sys.exit("Missing Supabase environment variables.")

    root = Path(a.folder).expanduser().resolve()
    thumb_root = Path(a.thumbnail_dir).expanduser().resolve()

    if not root.is_dir():
        sys.exit(f"Folder not found: {root}")

    thumb_root.mkdir(parents=True, exist_ok=True)

    files = sorted(
        f for f in root.rglob("*")
        if f.is_file() and f.suffix.lower() in EXTS
    )

    if not files:
        sys.exit("No supported images found.")

    sb = create_client(url, key)
    bucket = "family-photos"

    ok = 0
    failed = []

    print(f"Found {len(files)} photos.")
    print("Uploading THUMBNAILS ONLY. Originals will not be uploaded.")

    for i, f in enumerate(files, 1):
        rel = f.relative_to(root)

        safe = "/".join(
            part.replace(" ", "_") for part in rel.parts
        )

        stem = Path(safe).with_suffix("")
        album = rel.parts[0] if len(rel.parts) > 1 else a.album

        thumb_path = f"thumbnails/{stem}.jpg"

        try:
            # Read original locally only for thumbnail generation.
            with Image.open(f) as im:
                im = ImageOps.exif_transpose(im).convert("RGB")
                im.thumbnail((a.max_size, a.max_size))

                out = io.BytesIO()
                im.save(
                    out,
                    format="JPEG",
                    quality=a.quality,
                    optimize=True,
                    progressive=True
                )

            thumb_bytes = out.getvalue()

            # Save local thumbnail.
            local_thumb = thumb_root / rel.parent / (f.stem + ".jpg")
            local_thumb.parent.mkdir(parents=True, exist_ok=True)
            local_thumb.write_bytes(thumb_bytes)

            # Upload ONLY thumbnail.
            sb.storage.from_(bucket).upload(
                thumb_path,
                thumb_bytes,
                {
                    "content-type": "image/jpeg",
                    "upsert": "true"
                }
            )

            thumb_url = sb.storage.from_(bucket).get_public_url(
                thumb_path
            )

            # Database stores thumbnail URL only.
            # No original_url or original storage path.
            sb.table("photos").upsert(
                {
                    "file_name": f.name,
                    "album": album,
                    "public_url": thumb_url,
                    "storage_path": thumb_path
                },
                on_conflict="storage_path"
            ).execute()

            ok += 1

            print(
                f"[{i}/{len(files)}] OK {rel} "
                f"-> {len(thumb_bytes) / 1024:.0f} KB"
            )

        except Exception as e:
            failed.append((str(rel), str(e)))
            print(f"[{i}/{len(files)}] FAILED {rel}: {e}")

    print(f"\nFinished: {ok}/{len(files)} thumbnails uploaded.")

    print(f"Local thumbnails: {thumb_root}")

    if failed:
        Path("upload_errors.txt").write_text(
            "\n".join(f"{name}: {error}" for name, error in failed)
        )
        print(f"{len(failed)} failed. See upload_errors.txt")


if __name__ == "__main__":
    main()
