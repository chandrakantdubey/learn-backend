def pbkdf2(password, salt, iterations, dklen):
    raise NotImplementedError("TODO: pbkdf2")


def hash_password(password, salt=None, iterations=600000):
    raise NotImplementedError("TODO: hash_password")


def verify_password(password, encoded):
    raise NotImplementedError("TODO: verify_password")


def needs_rehash(encoded, min_iterations):
    raise NotImplementedError("TODO: needs_rehash")
