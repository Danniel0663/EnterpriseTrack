"""Create project-specific credentials used by Docker Compose."""
import os
from pathlib import Path
import secrets


def main():
    root = Path(__file__).resolve().parents[1]
    content = (root / ".env.example").read_text(encoding="utf-8").replace(
        "POSTGRES_PASSWORD=", f"POSTGRES_PASSWORD={secrets.token_hex(24)}"
    )
    try:
        fd = os.open(root / ".env", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError:
        print("Using the existing .env.")
        return
    with os.fdopen(fd, "w", encoding="utf-8") as output:
        output.write(content)
    print("Created the local .env.")


if __name__ == "__main__":
    main()
