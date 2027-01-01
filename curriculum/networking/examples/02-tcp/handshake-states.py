# Walk one connection through LISTEN, ESTABLISHED, FIN_WAIT2, CLOSE_WAIT and TIME_WAIT
# and read each state from the kernel's table in /proc/net/tcp (Linux only).
import os
import socket
import time

NAMES = {"01": "ESTABLISHED", "02": "SYN_SENT", "03": "SYN_RECV", "04": "FIN_WAIT1", "05": "FIN_WAIT2",
         "06": "TIME_WAIT", "07": "CLOSE", "08": "CLOSE_WAIT", "09": "LAST_ACK", "0A": "LISTEN", "0B": "CLOSING"}
HAVE_PROC = os.path.exists("/proc/net/tcp")


def state(local, remote):
    """State of the socket with this local and remote port, or None if the kernel has no such row."""
    with open("/proc/net/tcp") as f:
        for line in f.read().splitlines()[1:]:
            cols = line.split()
            if int(cols[1].split(":")[1], 16) == local and int(cols[2].split(":")[1], 16) == remote:
                return NAMES[cols[3]]
    return None


def expect(local, remote, want):
    if not HAVE_PROC:
        return
    for _ in range(200):  # state changes are immediate on loopback, the loop only absorbs scheduling noise
        if state(local, remote) == want:
            break
        time.sleep(0.005)
    got = state(local, remote)
    print(f"  {local:>5} -> {remote:<5} {got or 'no socket'}")
    assert got == want, f"expected {want}, got {got}"


server = socket.socket()
server.bind(("127.0.0.1", 0))
server.listen()
sport = server.getsockname()[1]
print("listening")
expect(sport, 0, "LISTEN")

client = socket.create_connection(server.getsockname())
cport = client.getsockname()[1]
conn, _ = server.accept()
print("connected")
expect(cport, sport, "ESTABLISHED")
expect(sport, cport, "ESTABLISHED")

client.shutdown(socket.SHUT_WR)  # client sends FIN
assert conn.recv(10) == b""  # the server reads end of stream
print("client sent FIN, server has not closed")
expect(cport, sport, "FIN_WAIT2")
expect(sport, cport, "CLOSE_WAIT")

conn.close()  # server sends FIN
print("server sent FIN")
expect(cport, sport, "TIME_WAIT")  # the side that closed first keeps the state
expect(sport, cport, None)  # the server's socket is gone
client.close()
server.close()
print("ok")
