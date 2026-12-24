import { fmtMoney } from "@/lib/format-time";
import type { RoomEvent } from "@/lib/rooms-rules";
import { tr } from "@/lib/tr";

/** What a server-written line of the conversation says, in the reader's language. */
export function eventText(e: RoomEvent, author: string): string {
  const v = e.v ?? {};
  switch (e.code) {
    case "room_opened":
      return tr("فتح الغرفة ({{v0}})", { v0: author });
    case "invoice_added":
      return tr("إدخال فاتورة ناقصة ({{v0}})، والرسم فيها {{v1}}", {
        v0: author,
        v1: fmtMoney(Number(v.tva)),
      });
    case "g50_sent":
      return tr("إرسال التصريح للموافقة ({{v0}}): {{v1}}", {
        v0: author,
        v1: fmtMoney(Number(v.total)),
      });
    case "g50_validated":
      return tr("المصادقة على التصريح ({{v0}}): {{v1}}", {
        v0: author,
        v1: fmtMoney(Number(v.total)),
      });
    case "g50_returned":
      return v.note
        ? tr("إعادة التصريح للتعديل ({{v0}}): {{v1}}", { v0: author, v1: v.note })
        : tr("إعادة التصريح للتعديل ({{v0}})", { v0: author });
    case "room_closed":
      return tr("نهاية الجلسة ({{v0}})", { v0: author });
    default:
      return "";
  }
}
