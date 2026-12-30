(function () {
  const W = window.Web;

  W.files = [
    { id: "f1", name: "quarterly-report-q3.pdf", family: "pdf", size: "2.4 MB", date: "12/14/2026, 9:41:12 AM", root: "0x9c41e2…a7b310" },
    { id: "f2", name: "harbour-at-dusk.jpg", family: "image", picture: "dusk", size: "3.1 MB", date: "12/14/2026, 9:40:58 AM", root: "0x4f8a07…1c2d9e" },
    { id: "f3", name: "lease-agreement.docx", family: "doc", size: "184.0 KB", date: "12/13/2026, 4:12:30 PM", root: "0xb27d51…90fe44" },
    { id: "f4", name: "budget-2027.xlsx", family: "sheet", size: "96.5 KB", date: "12/13/2026, 4:11:02 PM", root: "0x31c6aa…5e8b07" },
    { id: "f5", name: "team-offsite.pptx", family: "slides", size: "12.8 MB", date: "12/12/2026, 11:05:47 AM", root: "0xe90b3d…4a61f2" },
    { id: "f6", name: "harbour-walk.jpg", family: "image", picture: "harbour", size: "2.7 MB", date: "12/12/2026, 10:58:20 AM", root: "0x07d2c8…b3e915" },
    { id: "f7", name: "notes.md", family: "text", size: "4.2 KB", date: "12/11/2026, 6:20:14 PM", root: "0x5aa1f9…02cd38" },
    { id: "f8", name: "site-backup.zip", family: "archive", size: "48.0 MB", date: "12/10/2026, 8:02:41 AM", root: "0xc3e0b6…71a4d5" },
  ];
  W.trashed = [
    { id: "t1", name: "old-draft.docx", family: "doc", size: "92.3 KB", date: "12/9/2026, 3:15:09 PM", root: "0x8b1f40…e2c7a9", note: "from Contracts · 27 days left", from: "from Contracts", goes: "in 27 days", left: "27 days left" },
    { id: "t2", name: "receipt-scan.jpg", family: "image", picture: "harbour", size: "1.2 MB", date: "11/20/2026, 1:44:51 PM", root: "0x2de95c…6f0b13", note: "deleted within a day", from: "", goes: "within a day", left: "1 day left" },
    { id: "t3", name: "interview.mp3", family: "audio", size: "7.6 MB", date: "12/2/2026, 10:30:27 AM", root: "0x6c07ad…d95e28", note: "12 days left", from: "", goes: "in 12 days", left: "12 days left" },
  ];
  W.folders = [
    ["Contracts", "2 files", "12/14/2026, 9:41:12 AM"],
    ["Photos", "1 folder · 14 files", "12/13/2026, 6:18:04 PM"],
    ["Taxes 2026", "6 files", "12/10/2026, 2:05:33 PM"],
  ];
  W.firstDrive = { folders: [], trash: 0, balance: "$10.00", lasts: "about 6 weeks" };
  W.firstFiles = { files: W.files.slice(0, 4), folders: [] };
  W.activityLines = [
    ["9:41:15 AM", "quarterly-report-q3.pdf: in your drive"],
    ["9:41:02 AM", "harbour-at-dusk.jpg: in your drive"],
    ["9:38:44 AM", "Drive loaded from 0G Storage."],
  ];
})();
