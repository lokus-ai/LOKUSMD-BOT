
// Quick test to verify ticket system imports
const { TicketService } = require('./dist/services/ticketService');
const { TicketUtils } = require('./dist/utils/ticketUtils');

console.log('✅ Ticket system modules loaded successfully');
console.log('🎫 TicketService:', typeof TicketService);
console.log('🛠️ TicketUtils:', typeof TicketUtils);
