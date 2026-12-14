/**
 * Guru hanya boleh membuka tinjauan jawaban murid yang ada di kelasnya.
 * Founder dan admin tidak dikecualikan: yang dihitung adalah keanggotaan kelas.
 */
export function teacherOwnsStudent(studentId: string, classStudentIds: readonly string[]): boolean {
  if (!studentId || classStudentIds.length === 0) return false;
  return classStudentIds.includes(studentId);
}
