import type { StudentFile } from "@/lib/student.functions";
import type { DefenseSource } from "@/lib/student/defense";

/** The part of the student's file the defence is built from. */
export function defenseSource(file: StudentFile): DefenseSource {
  const { journey, works, memo } = file;
  const { info } = journey;
  return {
    path: journey.path ?? "academic",
    works,
    memo,
    info: {
      students: info.students
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean)
        .join("، "),
      supervisor: info.supervisor,
      university: info.university,
      field: info.field,
    },
  };
}

/** The university year a date falls in: September opens a new one. */
export function academicYear(now = new Date()): string {
  const y = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  return `${y}/${y + 1}`;
}
