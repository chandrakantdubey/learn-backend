import socket
import struct
import threading

DEFAULT_MAX_FRAME_SIZE = 1024 * 1024
HEADER = 4


class FrameTooLargeError(ValueError):
    def __init__(self, size, limit, frames=None):
        super().__init__(f"frame of {size} bytes exceeds the limit of {limit}")
        self.size = size
        self.limit = limit
        self.frames = frames if frames is not None else []


class TruncatedFrameError(ValueError):
    def __init__(self, pending):
        super().__init__(f"stream ended inside a frame ({pending} bytes buffered)")
        self.pending = pending


def encode_frame(payload, max_frame_size=DEFAULT_MAX_FRAME_SIZE):
    if not isinstance(payload, (bytes, bytearray, memoryview)):
        raise TypeError("payload must be bytes-like")
    if len(payload) > max_frame_size:
        raise FrameTooLargeError(len(payload), max_frame_size)
    return struct.pack(">I", len(payload)) + bytes(payload)


class FrameDecoder:
    def __init__(self, max_frame_size=DEFAULT_MAX_FRAME_SIZE):
        self._max = max_frame_size
        self._buf = bytearray()
        self._failure = None

    def feed(self, data):
        if self._failure:
            raise self._failure
        self._buf += data
        frames = []
        while len(self._buf) >= HEADER:
            (size,) = struct.unpack_from(">I", self._buf, 0)
            if size > self._max:
                self._failure = FrameTooLargeError(size, self._max, frames)
                raise self._failure
            if len(self._buf) < HEADER + size:
                break
            frames.append(bytes(self._buf[HEADER:HEADER + size]))
            del self._buf[:HEADER + size]
        return frames

    def close(self):
        if self._failure:
            raise self._failure
        if self._buf:
            raise TruncatedFrameError(len(self._buf))

    @property
    def pending(self):
        return len(self._buf)


class EchoServer:
    def __init__(self, listener, max_frame_size):
        self.host, self.port = listener.getsockname()[:2]
        self._listener = listener
        self._max = max_frame_size
        self._lock = threading.Lock()
        self._conns = set()
        self._closed = False
        self._thread = threading.Thread(target=self._accept_loop, daemon=True)
        self._thread.start()

    def _accept_loop(self):
        while True:
            try:
                conn, _ = self._listener.accept()
            except OSError:
                return
            with self._lock:
                if self._closed:
                    conn.close()
                    return
                self._conns.add(conn)
            threading.Thread(target=self._serve, args=(conn,), daemon=True).start()

    def _serve(self, conn):
        decoder = FrameDecoder(self._max)
        try:
            while True:
                data = conn.recv(4096)
                if not data:
                    break
                try:
                    frames = decoder.feed(data)
                except FrameTooLargeError as err:
                    for frame in err.frames:
                        conn.sendall(encode_frame(frame, self._max))
                    break
                for frame in frames:
                    conn.sendall(encode_frame(frame, self._max))
        except OSError:
            pass
        finally:
            with self._lock:
                self._conns.discard(conn)
            conn.close()

    def close(self):
        with self._lock:
            self._closed = True
            conns = list(self._conns)
        try:
            self._listener.shutdown(socket.SHUT_RDWR)  # wakes a blocked accept()
        except OSError:
            pass
        self._listener.close()
        for conn in conns:
            try:
                conn.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass
            conn.close()
        self._thread.join(timeout=2)


def start_echo_server(host="127.0.0.1", port=0, max_frame_size=DEFAULT_MAX_FRAME_SIZE):
    listener = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    listener.bind((host, port))
    listener.listen()
    return EchoServer(listener, max_frame_size)


def send_frames(address, payloads, max_frame_size=DEFAULT_MAX_FRAME_SIZE, timeout=5.0):
    wire = b"".join(encode_frame(p, max_frame_size) for p in payloads)
    if not payloads:
        return []
    decoder = FrameDecoder(max_frame_size)
    replies = []
    with socket.create_connection(address, timeout=timeout) as sock:
        sock.sendall(wire)
        while len(replies) < len(payloads):
            data = sock.recv(4096)
            if not data:
                raise ConnectionError(f"connection closed after {len(replies)} of {len(payloads)} replies")
            replies.extend(decoder.feed(data))
    return replies
