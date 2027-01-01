# Three ways for a server to end a connection, and what the client sees:
#   fin     close after reading everything: FIN, the client reads end of stream
#   linger0 close with SO_LINGER {on, 0 s}: RST, the client gets ECONNRESET
#   unread  close while received data is unread: the kernel sends RST
import socket
import struct
import threading
import time


def scenario(kind):
    server = socket.socket()
    server.bind(("127.0.0.1", 0))
    server.listen()

    def serve():
        conn, _ = server.accept()
        if kind == "unread":
            time.sleep(0.05)  # the client's bytes are in our receive buffer, and we never read them
        else:
            assert conn.recv(100) == b"hello"
        if kind == "linger0":
            conn.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0))  # discard and reset on close
        conn.close()

    thread = threading.Thread(target=serve)
    thread.start()
    client = socket.create_connection(server.getsockname())
    client.sendall(b"hello")
    try:
        outcome = "EOF" if client.recv(100) == b"" else "data"
    except ConnectionResetError:
        outcome = "ECONNRESET"
    thread.join()
    client.close()
    server.close()
    return outcome


results = {kind: scenario(kind) for kind in ("fin", "linger0", "unread")}
for kind, outcome in results.items():
    print(f"{kind:8} -> client read: {outcome}")
assert results == {"fin": "EOF", "linger0": "ECONNRESET", "unread": "ECONNRESET"}
print("ok")
