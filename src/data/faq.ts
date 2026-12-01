// Plain answers to what clients ask first. Kept free of numbers that would
// need updating: prices and dates are agreed per project.
export const faqs = [
  {
    q: 'What does a project cost?',
    a: 'It depends on the scope, so I do not publish a price list. After a first conversation you get a written scope and a price for a first milestone, so you know the cost before you commit to anything.',
  },
  {
    q: 'How long does it take?',
    a: 'A focused first version usually takes weeks, not months. You see a working link early and it is updated as the build goes on, so progress is something you can click, not a status report.',
  },
  {
    q: 'Can you work on software that already exists?',
    a: 'Yes. Taking over, speeding up and modernising an existing product is some of the work I enjoy most. EVAMED, the first project on this page, was exactly that.',
  },
  {
    q: 'Who owns the code?',
    a: 'You do. The code lives in your repository and the hosting sits in your accounts, with documentation, so you are never locked in to me.',
  },
  {
    q: 'What do you need from me to start?',
    a: 'A few lines about who the app is for and what problem it solves. You do not need a specification. Working out what to build is part of the job.',
  },
  {
    q: 'What happens after launch?',
    a: 'You can run it yourself with the handover notes, or keep me on for fixes and new features. Either way, the handover is written so another developer could pick it up.',
  },
] as const;
