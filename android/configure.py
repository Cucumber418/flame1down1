"""Write the game origin and its Android network policy into generated resources."""

import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from xml.sax.saxutils import escape


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def origins(address):
    if not address:
        raise SystemExit("Set F1D_ANDROID_SERVER to the address of the game server.")
    explicit = "://" in address
    try:
        parts = urllib.parse.urlsplit(address if explicit else "//" + address)
        port = parts.port
    except ValueError:
        raise SystemExit("Invalid game server address.") from None
    if (parts.scheme not in ("", "http", "https") or
            not re.fullmatch(r"[a-z0-9:.\-]+", parts.hostname or "") or
            parts.username is not None or parts.path not in ("", "/") or
            parts.query or parts.fragment or any(char.isspace() for char in address)):
        raise SystemExit("Use an HTTP(S) game server origin without a path or credentials.")
    host = parts.netloc.lower()
    if explicit:
        return [f"{parts.scheme}://{host}"]
    if port is not None:
        return [f"https://{host}", f"http://{host}"]
    return [f"https://{host}", f"http://{host}:8080", f"http://{host}"]


def resolve(address):
    client = urllib.request.build_opener(NoRedirect())
    for origin in origins(address):
        try:
            with client.open(origin + "/ping", timeout=6) as response:
                if response.status == 200 and response.read(16).strip() == b"ok":
                    return origin
        except (urllib.error.URLError, OSError):
            continue
    raise SystemExit("The game server did not return 'ok' from /ping.")


def configure(resource_dir):
    origin = resolve(os.environ.get("F1D_ANDROID_SERVER", "").strip())
    (resource_dir / "values" / "game_server.xml").write_text(
        f'<resources><string name="game_server">{escape(origin + "/")}</string></resources>\n',
        encoding="utf-8",
    )
    network = '<base-config cleartextTrafficPermitted="false"/>'
    parsed = urllib.parse.urlsplit(origin)
    if parsed.scheme == "http":
        network += (
            '<domain-config cleartextTrafficPermitted="true">'
            f'<domain includeSubdomains="false">{escape(parsed.hostname)}</domain></domain-config>'
        )
    (resource_dir / "xml").mkdir(exist_ok=True)
    (resource_dir / "xml" / "game_network.xml").write_text(
        f"<network-security-config>{network}</network-security-config>\n", encoding="utf-8"
    )
    print(f"Verified the game server via {parsed.scheme.upper()}.")


if __name__ == "__main__":
    configure(Path(sys.argv[1]))
