class FramingError(Exception):
    def __init__(self, code, message=""):
        super().__init__(message or code)
        self.code = code


def create_body_decoder(headers, max_body_size=1048576, max_line_length=1024, max_trailer_bytes=8192):
    raise NotImplementedError("TODO: create_body_decoder")
