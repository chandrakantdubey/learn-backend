package lesson

type User struct {
	ID, Role, Org string
}

type Resource struct {
	Owner, Org string
}

func Decide(user *User, action string, res Resource) string { panic("TODO: Decide") }
