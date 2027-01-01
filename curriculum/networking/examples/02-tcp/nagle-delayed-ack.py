# Write-write-read with small writes, Nagle's algorithm on and off (TCP_NODELAY).
# The client sends a 5-byte header and a 5-byte body with two send calls, then waits for a reply.
# With Nagle on, the second send waits for the ACK of the first, and the server delays that ACK.
# Whether the stall shows depends on the kernel, so the example asserts the option and the data and prints the timings.
import socket
import threading
import time

ROUNDS = 5


def server_loop(listener):
    conn, _ = listener.accept()
    with conn:
        while True:
            got = b""
            while len(got) < 10:
                chunk = conn.recv(100)
                if not chunk:
                    return
                got += chunk
            conn.sendall(b"ok")


def measure(nodelay):
    listener = socket.socket()
    listener.bind(("127.0.0.1", 0))
    listener.listen()
    thread = threading.Thread(target=server_loop, args=(listener,))
    thread.start()
    client = socket.create_connection(listener.getsockname())
    client.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, int(nodelay))
    assert bool(client.getsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY)) == nodelay
    times = []
    for _ in range(ROUNDS):
        start = time.perf_counter()
        client.sendall(b"hdr-1")
        client.sendall(b"body1")
        assert client.recv(10) == b"ok"
        times.append((time.perf_counter() - start) * 1000)
    client.close()
    thread.join()
    listener.close()
    return times


plain = socket.socket()
assert plain.getsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY) == 0  # Python leaves Nagle on by default
plain.close()

for nodelay in (False, True):
    times = measure(nodelay)
    label = "TCP_NODELAY on " if nodelay else "TCP_NODELAY off"
    print(f"{label}: " + " ".join(f"{t:6.2f}" for t in times) + " ms per round trip")
print("ok")
