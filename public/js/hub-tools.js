/**
 * Single source of truth for all StudyHub modules.
 * To add a new sub-app later, add one object to TOOLS below.
 */
export const HUB_BRAND = {
  name: 'CollegeStudent',
  tagline: 'One calm workspace for your entire semester.',
  subtitle:
    'Built for students who want fast, distraction-free tools that work equally well on phones and laptops. Attend75 is live today — more modules roll out right here.',
};

export const TOOLS = [
  {
    id: 'attend75',
    name: 'Attend75',
    status: 'live', // 'live' | 'in_progress' | 'coming_soon'
    statusLabel: 'Live',
    category: 'Attendance',
    href: '/attend75',
    accent: '#2dd4bf',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`,
    description:
      'Mark daily subject-wise attendance with stacking clicks, weekly timetable filtering, Google Sign-In sync, and live 75% skip/attend math.',
    ctaLabel: 'Launch Attend75',
    roadmap: [
      'Stack multiple classes per day (1P, 2P, 3P)',
      'Instant "You can skip X" / "Attend next X" advice',
      'Weekly timetable, calendar, CSV & JSON backup',
    ],
  },
  {
    id: 'exam-planner',
    name: 'Timetable & Exam Planner',
    status: 'in_progress',
    statusLabel: 'In Progress',
    category: 'Planning',
    href: null,
    accent: '#60a5fa',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/></svg>`,
    description:
      'Full semester class timetable with room numbers, exam countdowns, and a simple revision block schedule synced to your account.',
    ctaLabel: 'View roadmap',
    roadmap: [
      'Time-slot weekly grid with rooms & instructors',
      'Mid-sem & final exam countdown cards',
      'Shared subject list with Attend75',
    ],
  },
  {
    id: 'study-sheet',
    name: 'Notes / PPT-to-Study-Sheet Converter',
    status: 'coming_soon',
    statusLabel: 'Coming Soon',
    category: 'Study',
    href: null,
    accent: '#a78bfa',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>`,
    description:
      'Turn lecture slides and rough notes into clean, printable one-page cheat sheets with key formulas, definitions, and quick-review bullets.',
    ctaLabel: 'View roadmap',
    roadmap: [
      'Drop in PDF/PPTX slides or paste rough notes',
      'Auto-organized formula & definition blocks',
      'Print-ready & mobile-friendly revision layout',
    ],
  },
  {
    id: 'cgpa-calc',
    name: 'CGPA / SGPA & Lab Credit Calculator',
    status: 'coming_soon',
    statusLabel: 'Coming Soon',
    category: 'Grades',
    href: null,
    accent: '#fbbf24',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="10" x2="10" y2="10"/><line x1="14" y1="10" x2="16" y2="10"/><line x1="8" y1="14" x2="10" y2="14"/><line x1="14" y1="14" x2="16" y2="14"/><line x1="8" y1="18" x2="16" y2="18"/></svg>`,
    description:
      'Model your semester SGPA and cumulative CGPA with weighted theory + lab credits, plus "what grade do I need?" target checks.',
    ctaLabel: 'View roadmap',
    roadmap: [
      'Support 10-point and 4-point grading scales',
      'Separate theory, lab, and elective credit weights',
      'Target CGPA planner across remaining semesters',
    ],
  },
  {
    id: 'syllabus-tracker',
    name: 'Syllabus & Assignment Tracker',
    status: 'coming_soon',
    statusLabel: 'Coming Soon',
    category: 'Coursework',
    href: null,
    accent: '#fb7185',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M9 9l2 2 4-4"/></svg>`,
    description:
      'Check off syllabus units topic by topic, track lab records and assignments, and never get surprised by a submission deadline.',
    ctaLabel: 'View roadmap',
    roadmap: [
      'Unit-by-unit syllabus progress bar per subject',
      'Upcoming assignment & lab deadline list',
      'Exam readiness snapshot synced with your account',
    ],
  },
];
