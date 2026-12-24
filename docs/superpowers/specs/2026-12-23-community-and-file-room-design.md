# AuditNova community and the file room

Approved by the project owner on 2026-12-23 ("عجبتني مجتمع أوديتنوفا واقتراحاتك الاخيرة نلتزم بها"),
after an interactive mock-up.

## Intent

Give the hub one shared place where companies, accountants, investors and academics meet, and a
room where a company and its accountant work on the same live G50 and leave with decisions, tasks
and written minutes.

## Goals

1. **File room** (no audio or video yet). A company, or its active accountant, opens a room on one
   month of the company's G50. Everyone in it sees the same figures, computed live from that
   month's invoices and payslips. The company and its accountant can add a missing invoice there;
   the total changes for everybody. The accountant sends the G50 for approval, the company
   approves it or returns it, without leaving the room.
2. Rooms also work without a file, for any two or more members (topic, chat, decisions, minutes).
3. Chat; decisions with a responsible person and a due date; closing the room writes the minutes
   (who came, decisions, opening and closing totals, invoices added) and each decision becomes a
   task for its owner. Minutes can be printed or saved as PDF.
4. **Community page** "مجتمع أوديتنوفا" (Communauté AuditNova / AuditNova Community): announcements
   in the platform's name (new, exclusive, update) shown on top and sent to everyone's
   notifications; posts (news, question, opportunity, poll), replies, "useful", report; filters by
   account type; "open a room about this".

## Non-goals (later steps)

Audio and video, the classroom, open rooms visible to all, course
announcements (they stay in the professor's account), images in posts.

## Anti-goals

- Someone reading a company's figures without the company or its accountant letting them in.
- An accountant whose access was revoked still reading the room.
- A demo account's post passing for a real person's: demo accounts carry a visible label.

## Approaches

1. *Rooms around the file, chat and decisions first* (chosen): testable now, no running cost.
2. Video first: needs a media service that is paid at scale.
3. The feed first, rooms later.

## Who may do what

| | company (file owner) | its accountant | invited by the company | room without file |
|---|---|---|---|---|
| open a file room | yes | yes | no | anyone |
| invite | anyone | the company only | no | the host |
| see the figures | yes | while access is active | totals only | - |
| add an invoice | yes | yes | no | - |
| send for approval | - | yes | no | - |
| approve or return | yes | no | no | - |
| chat, decisions | yes | yes | yes | members |
| close and write minutes | yes | if host | no | the host |

Room and membership rows are written only by the server after these checks; the browser can only
add chat messages and decisions, under database rules. An office holds 3 people, a meeting 8.
Rooms refresh through Supabase Realtime, and every 5 seconds as a fallback.
The production migration and the merge need the owner's explicit approval.

## Voice in the rooms (second step, 2026-12-24)

**What members get.** A microphone button in the room header: join by voice, mute, leave,
or only listen. Each member's tile shows who is on voice, who is muted and who is heard
right now. Audio only. Nothing is recorded.

**How it works.** A room has 8 seats at most, so every pair of members is connected
directly (WebRTC, encrypted between the two browsers). No media server is needed. The
database passes the two short messages that open each connection (`voice_sync`,
`voice_send`) and deletes them once read. The member who came later makes the offer, so
two browsers never offer to each other at the same time.

**Who may talk.** The same rule as writing in the room: joined, still allowed, room open.
It is checked at every turn (1 to 3 seconds), so closing the room, removing a member or
withdrawing an accountant's access ends their voice at once. The voice tables are closed
to browsers; only the four functions reach them.

**Relay.** Some mobile operators and company firewalls block direct connections. With a
Cloudflare TURN key (`TURN_KEY_ID`, `TURN_KEY_API_TOKEN`, Worker secrets) the encrypted
sound goes through a relay there. Without the key, voice works on the other networks, and
members who cannot be reached are told so after 30 seconds.

**Considered and left out.** A media server (Cloudflare SFU): it is useful above about
8 people or with cameras, and it adds an account, a secret and a cost that audio for a
small room does not need. To be looked at again for the classroom.
