booker/
├── index.html
├── styles.css
└── js/
    ├── store.js      # Data layer (localStorage persistence + business logic + invoices, payments, contracts, invoice templates)
    ├── ui.js         # Reusable UI helpers (toasts, modals, badges, slide-in drawer with blurred backdrop)
    ├── views.js      # Page renderers (Bookings, Clients, Client 360, Billing, Dashboard, Calendar, Reports, Settings)
    └── app.js        # Main controller (state, routing, events, billing workflows, print engine)

