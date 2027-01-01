class ConfigError(Exception):
    def __init__(self, problems):
        super().__init__(f"invalid configuration: {problems}")
        self.problems = problems


def load_config(env, schema):
    raise NotImplementedError("TODO: load_config")
