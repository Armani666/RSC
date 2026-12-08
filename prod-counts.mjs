import { Client } from 'pg';
const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const tickets = await client.query('select status, count(*)::int as count from "DigitalTicket" group by status order by status');
const reservations = await client.query('select status, count(*)::int as count from "Reservation" group by status order by status');
const demo = await client.query('select r."demo", t.status, count(*)::int as count from "DigitalTicket" t join "Raffle" f on f.id=t."raffleId" join "Organization" r on r.id=f."organizationId" group by r."demo", t.status order by r."demo", t.status');
console.log(JSON.stringify({ tickets: tickets.rows, reservations: reservations.rows, ticketsByDemoAndStatus: demo.rows }));
await client.end();
