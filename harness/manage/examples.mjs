// Fictional businesses shared by the public gallery and the initial local setup.
export const examples = [
  {
    name: 'Cedar Spoke Bike Repair',
    voice: 'Jameson',
    greeting: 'Thanks for calling Cedar Spoke Bike Repair. How can I help?',
    fallback: 'The repair team can help with that. Please ask at the service desk.',
    entries: [
      { question: 'When is the shop open?', answer: 'The shop is open Tuesday through Saturday, from ten in the morning to six in the evening.' },
      { question: 'Do you fix flat tires?', answer: 'Yes. Bring the whole bike or just the wheel to the service desk.' },
      { question: 'Can you work on an electric bike?', answer: 'We service tires, brakes and drivetrains on electric bikes. Please check with a technician about batteries or motors.' }
    ]
  },
  {
    name: 'Juniper Landing Hotel',
    voice: 'Savannah',
    greeting: 'Thanks for calling Juniper Landing Hotel. What would you like to know?',
    fallback: 'The front desk can help with that. Please ask the hotel staff directly.',
    entries: [
      { question: 'What time can I check in?', answer: 'Check-in starts at three in the afternoon. Check-out is at eleven in the morning.' },
      { question: 'Does the hotel have parking?', answer: 'Yes. Guest parking is behind the hotel. Ask the front desk for a parking pass when you arrive.' },
      { question: 'When is breakfast served?', answer: 'Breakfast is served from seven to ten each morning in the lobby.' }
    ]
  }
]
