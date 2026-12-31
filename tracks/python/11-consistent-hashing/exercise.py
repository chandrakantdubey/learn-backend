class Ring:
    def __init__(self, vnodes=100):
        raise NotImplementedError("TODO: __init__")

    def add_node(self, name):
        raise NotImplementedError("TODO: add_node")

    def remove_node(self, name):
        raise NotImplementedError("TODO: remove_node")

    def get_node(self, key):
        raise NotImplementedError("TODO: get_node")

    def get_nodes(self, key, n):
        raise NotImplementedError("TODO: get_nodes")

    @property
    def nodes(self):
        raise NotImplementedError("TODO: nodes")
