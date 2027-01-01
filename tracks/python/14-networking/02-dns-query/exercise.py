TYPES = {"A": 1, "CNAME": 5, "AAAA": 28}


class MalformedMessage(ValueError):
    pass


def encode_name(name):
    raise NotImplementedError("TODO: encode_name")


def build_query(id, name, type="A", rd=True):
    raise NotImplementedError("TODO: build_query")


def decode_response(buf):
    raise NotImplementedError("TODO: decode_response")


def addresses_for(response, name, type="A"):
    raise NotImplementedError("TODO: addresses_for")


def resolve(port, name, type="A", id=None, host="127.0.0.1", timeout=2.0):
    raise NotImplementedError("TODO: resolve")
