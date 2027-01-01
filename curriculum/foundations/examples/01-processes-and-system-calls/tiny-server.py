# A server with no framework: the system calls it makes are the whole story. Used with strace in the chapter.
# It prints the port, answers one HTTP request and exits. By default it sends that request to itself and checks the answer.
# With --serve it waits for an outside client instead (for example curl), which is how the chapter traces it.
import socket
import sys
import threading
import urllib.request


def serve(listener):
    conn, _ = listener.accept()
    data = conn.recv(4096)
    body = b"hello\n"
    conn.sendall(b"HTTP/1.1 200 OK\r\nContent-Length: %d\r\nConnection: close\r\n\r\n" % len(body) + body)
    conn.close()
    return data


listener = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
listener.bind(("127.0.0.1", 0))
listener.listen(128)
port = listener.getsockname()[1]
print(f"listening on 127.0.0.1:{port}", flush=True)

if "--serve" not in sys.argv:
    t = threading.Thread(target=serve, args=(listener,))
    t.start()
    with urllib.request.urlopen(f"http://127.0.0.1:{port}/") as r:
        assert r.read() == b"hello\n"
    t.join()
    print("self-test ok")
else:
    serve(listener)
listener.close()
