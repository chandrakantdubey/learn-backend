# Half-close: the client shuts down its write side (sends FIN) and keeps reading.
# The server cannot know the request is complete until it sees end of stream,
# so the reply can only be sent after the FIN.
import socket
import threading

server = socket.socket()
server.bind(("127.0.0.1", 0))
server.listen()
server_saw = []


def serve():
    conn, _ = server.accept()
    with conn:
        data = b""
        while chunk := conn.recv(4096):  # returns b"" when the peer's FIN arrives
            data += chunk
        server_saw.append(data)
        conn.sendall(f"{len(data.split())} words, {len(data)} bytes\n".encode())  # our direction is still open


thread = threading.Thread(target=serve)
thread.start()

client = socket.create_connection(server.getsockname())
client.sendall(b"alpha beta\n")
client.sendall(b"gamma")
client.shutdown(socket.SHUT_WR)  # FIN: "I have nothing more to send"

reply = b""
while chunk := client.recv(4096):  # read until the server closes too
    reply += chunk
client.close()
thread.join()
server.close()

print("server received:", server_saw[0])
print("client received:", reply)
assert server_saw == [b"alpha beta\ngamma"]
assert reply == b"3 words, 16 bytes\n"
print("ok")
