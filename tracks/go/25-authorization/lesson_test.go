package lesson

import "testing"

func user(role, id string) *User { return &User{ID: id, Role: role, Org: "acme"} }

var doc = Resource{Owner: "u2", Org: "acme"}

func expect(t *testing.T, u *User, action string, res Resource, want string) {
	t.Helper()
	if got := Decide(u, action, res); got != want {
		t.Fatalf("%v %s: got %s want %s", u, action, got, want)
	}
}

func TestUnauthenticated(t *testing.T) { expect(t, nil, "read", doc, "unauthenticated") }

func TestOtherOrgIsNotFoundForEveryRoleAndAction(t *testing.T) {
	other := Resource{Owner: "u1", Org: "globex"}
	for _, role := range []string{"admin", "member", "viewer"} {
		for _, action := range []string{"read", "update", "delete", "create"} {
			expect(t, user(role, "u1"), action, other, "not_found")
		}
	}
}

func TestAdmin(t *testing.T) {
	for _, action := range []string{"read", "create", "update", "delete"} {
		expect(t, user("admin", "u1"), action, doc, "allow")
	}
}

func TestMemberOwnsOnlyTheirResources(t *testing.T) {
	m := user("member", "u1")
	expect(t, m, "read", doc, "allow")
	expect(t, m, "create", doc, "allow")
	expect(t, m, "update", doc, "forbidden")
	expect(t, m, "delete", doc, "forbidden")
	mine := Resource{Owner: "u1", Org: "acme"}
	expect(t, m, "update", mine, "allow")
	expect(t, m, "delete", mine, "allow")
}

func TestViewerReadsOnly(t *testing.T) {
	v := user("viewer", "u2")
	expect(t, v, "read", doc, "allow")
	for _, action := range []string{"create", "update", "delete"} {
		expect(t, v, action, doc, "forbidden")
	}
}

func TestUnknownRoleOrActionIsForbidden(t *testing.T) {
	expect(t, user("intern", "u1"), "read", doc, "forbidden")
	expect(t, user("admin", "u1"), "launch", doc, "forbidden")
}
