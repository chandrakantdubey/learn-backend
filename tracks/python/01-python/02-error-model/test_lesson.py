import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class ErrorModelTest(unittest.TestCase):
    def test_app_error(self):
        err = lesson.AppError("rate_limited", 429, "slow down")
        self.assertIsInstance(err, Exception)
        self.assertEqual((err.code, err.status, err.message, str(err)), ("rate_limited", 429, "slow down", "slow down"))

    def test_subclasses(self):
        nf = lesson.NotFoundError("user", 7)
        self.assertIsInstance(nf, lesson.AppError)
        self.assertEqual((nf.status, nf.code, str(nf)), (404, "not_found", "user 7 not found"))
        ve = lesson.ValidationError([{"path": "email", "message": "invalid"}])
        self.assertEqual((ve.status, ve.code, ve.fields), (400, "validation_failed", [{"path": "email", "message": "invalid"}]))
        ce = lesson.ConflictError("email taken")
        self.assertEqual((ce.status, ce.code, ce.message), (409, "conflict", "email taken"))
        self.assertTrue(issubclass(lesson.NotFoundError, Exception))
        self.assertTrue(issubclass(lesson.AppError, Exception))

    def test_to_error_response(self):
        self.assertEqual(lesson.to_error_response(lesson.NotFoundError("order", "o1")), (404, {"error": {"code": "not_found", "message": "order o1 not found"}}))
        fields = [{"path": "name", "message": "required"}]
        self.assertEqual(lesson.to_error_response(lesson.ValidationError(fields)), (400, {"error": {"code": "validation_failed", "message": "validation failed", "fields": fields}}))

    def test_unexpected_errors_do_not_leak(self):
        status, body = lesson.to_error_response(RuntimeError("password=hunter2 in SQL"))
        self.assertEqual((status, body), (500, {"error": {"code": "internal", "message": "Internal Server Error"}}))
        self.assertNotIn("hunter2", str(body))

    def test_wrap_not_found_keeps_the_cause(self):
        users = {"u1": "Ann"}
        self.assertEqual(lesson.wrap_not_found("user", "u1", lambda: users["u1"]), "Ann")
        with self.assertRaises(lesson.NotFoundError) as ctx:
            lesson.wrap_not_found("user", "u9", lambda: users["u9"])
        self.assertIsInstance(ctx.exception.__cause__, KeyError)
        self.assertEqual(str(ctx.exception), "user u9 not found")

    def test_wrap_not_found_lets_other_errors_through(self):
        def boom():
            raise ValueError("bad")

        with self.assertRaises(ValueError):
            lesson.wrap_not_found("user", "u1", boom)


if __name__ == "__main__":
    unittest.main()
