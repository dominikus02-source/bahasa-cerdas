export function isAuthEmail(value: string): boolean {
  const email = value.trim();
  return email.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

type RegistrationFieldError = {
  field: "fullName" | "email" | "password";
  message: string;
};

export function validateRegistrationFields(input: {
  fullName: string;
  email: string;
  password: string;
}): RegistrationFieldError | null {
  const fullName = input.fullName.trim();
  if (!fullName || fullName.length > 100) return { field: "fullName", message: "Isi nama lengkap, maksimal 100 karakter." };
  if (!isAuthEmail(input.email)) return { field: "email", message: "Isi alamat email yang bisa kamu buka, misalnya nama@contoh.com." };
  if (input.password.length < 8 || input.password.length > 128) {
    return { field: "password", message: "Kata sandi harus terdiri dari 8–128 karakter." };
  }
  return null;
}
