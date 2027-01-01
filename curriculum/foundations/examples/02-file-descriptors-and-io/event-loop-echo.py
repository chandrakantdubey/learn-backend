# One thread serves 300 concurrent connections. The server and the 300 clients are all in this process,
# driven by one selectors loop (epoll on Linux, kqueue on macOS): wait until sockets are ready, then act.
import selectors
import socket
import time

CLIENTS = 300
sel = selectors.DefaultSelector()
print("selector:", type(sel).__name__)

listener = socket.socket()
listener.bind(("127.0.0.1", 0))
listener.listen(CLIENTS)
listener.setblocking(False)
sel.register(listener, selectors.EVENT_READ, "accept")
port = listener.getsockname()[1]

for i in range(CLIENTS):  # non-blocking connect returns at once, completion shows up as "writable"
    c = socket.socket()
    c.setblocking(False)
    c.connect_ex(("127.0.0.1", port))
    sel.register(c, selectors.EVENT_WRITE, ("client", i))

accepted, replies = 0, {}
t0 = time.perf_counter()
while len(replies) < CLIENTS:
    for key, events in sel.select(timeout=5):
        sock, what = key.fileobj, key.data
        if what == "accept":
            while True:  # drain the accept queue
                try:
                    conn, _ = sock.accept()
                except BlockingIOError:
                    break
                accepted += 1
                conn.setblocking(False)
                sel.register(conn, selectors.EVENT_READ, "echo")
        elif what == "echo":
            data = sock.recv(4096)
            if data:
                sock.sendall(data)  # small message, fits the send buffer
            sel.unregister(sock)
            sock.close()
        elif events & selectors.EVENT_WRITE:  # client connected: send, then wait for the reply
            sock.send(f"client-{what[1]}".encode())
            sel.modify(sock, selectors.EVENT_READ, ("reply", what[1]))
        else:  # client readable: the reply
            replies[what[1]] = sock.recv(4096).decode()
            sel.unregister(sock)
            sock.close()
ms = (time.perf_counter() - t0) * 1000
print(f"{len(replies)} echoes in {ms:.0f} ms, {accepted} connections accepted")
assert all(replies[i] == f"client-{i}" for i in range(CLIENTS))
assert accepted == CLIENTS
listener.close()
sel.close()
