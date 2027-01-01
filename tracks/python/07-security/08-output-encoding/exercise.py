import secrets


def escape_html(value) -> str:
    raise NotImplementedError("TODO: escape_html")


def escape_attr(value) -> str:
    raise NotImplementedError("TODO: escape_attr")


def escape_js_string(value) -> str:
    raise NotImplementedError("TODO: escape_js_string")


def safe_url(url) -> str | None:
    raise NotImplementedError("TODO: safe_url")


def render_template(template: str, data: dict) -> str:
    raise NotImplementedError("TODO: render_template")


def generate_nonce(random_bytes=secrets.token_bytes) -> str:
    raise NotImplementedError("TODO: generate_nonce")


def build_csp(nonce, img_src=(), connect_src=(), report_uri=None) -> str:
    raise NotImplementedError("TODO: build_csp")
