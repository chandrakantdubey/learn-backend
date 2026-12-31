package lesson

func PBKDF2(password, salt []byte, iterations, dkLen int) []byte { panic("TODO: PBKDF2") }

func HashPassword(password string, salt []byte, iterations int) string {
	panic("TODO: HashPassword")
}

func VerifyPassword(password, encoded string) bool { panic("TODO: VerifyPassword") }

func NeedsRehash(encoded string, minIterations int) bool { panic("TODO: NeedsRehash") }
