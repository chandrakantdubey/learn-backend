import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

def user(role, id="u1", org="acme"):
    return {"id": id, "role": role, "org": org}


DOC = {"owner": "u2", "org": "acme"}


class AuthorizationTest(unittest.TestCase):
    def test_unauthenticated(self):
        self.assertEqual(lesson.decide(None, "read", DOC), "unauthenticated")

    def test_other_org_is_not_found_for_every_role_and_action(self):
        other = {"owner": "u1", "org": "globex"}
        for role in ("admin", "member", "viewer"):
            for action in ("read", "update", "delete", "create"):
                self.assertEqual(lesson.decide(user(role, "u1"), action, other), "not_found", (role, action))

    def test_admin(self):
        for action in ("read", "create", "update", "delete"):
            self.assertEqual(lesson.decide(user("admin"), action, DOC), "allow")

    def test_member_owns_only_their_resources(self):
        m = user("member", "u1")
        self.assertEqual(lesson.decide(m, "read", DOC), "allow")
        self.assertEqual(lesson.decide(m, "create", DOC), "allow")
        self.assertEqual(lesson.decide(m, "update", DOC), "forbidden")
        self.assertEqual(lesson.decide(m, "delete", DOC), "forbidden")
        mine = {"owner": "u1", "org": "acme"}
        self.assertEqual(lesson.decide(m, "update", mine), "allow")
        self.assertEqual(lesson.decide(m, "delete", mine), "allow")

    def test_viewer_reads_only(self):
        v = user("viewer", "u2")
        self.assertEqual(lesson.decide(v, "read", DOC), "allow")
        for action in ("create", "update", "delete"):
            self.assertEqual(lesson.decide(v, action, DOC), "forbidden")

    def test_unknown_role_or_action_is_forbidden(self):
        self.assertEqual(lesson.decide(user("intern"), "read", DOC), "forbidden")
        self.assertEqual(lesson.decide(user("admin"), "launch", DOC), "forbidden")


if __name__ == "__main__":
    unittest.main()
