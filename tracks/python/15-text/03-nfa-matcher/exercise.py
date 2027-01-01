class PatternError(Exception):
    """Invalid pattern syntax. `position` is the index (in characters) of the offending character."""

    def __init__(self, message, position):
        super().__init__(f"{message} at position {position}")
        self.position = position


def compile_pattern(pattern):
    """Parse and compile `pattern`. Raises PatternError on invalid syntax.

    Returns an object with search(text) -> bool: True if the pattern matches anywhere in text.
    """
    raise NotImplementedError("TODO: compile_pattern")
