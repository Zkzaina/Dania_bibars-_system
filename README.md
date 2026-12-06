# Dania Baibars reservation system

First implementation of the internal Arabic booking workspace for the Souq and Mall branches. The server uses Python 3.10+ with SQLite and the browser interface uses plain JavaScript. The operating system needs the IANA time zone database for Asia/Amman.

```sh
python3 server.py --demo
```

Open http://127.0.0.1:3000. The demo database contains fictional bookings with dates relative to launch. Run without `--demo` for a separate, empty database. Use `--db PATH` to choose a database file. The server binds to loopback by default. Demo role selection is available only with `--demo`. Use a separate database for staff rollout.

## Implemented

- Arabic RTL dashboard, booking list with search and filters, and monthly calendar.
- Four booking types with optional customer details and branch selection.
- Event and rental drafts, deposit-based confirmation, direct confirmation for henna and sales, and draft editing.
- Payment history and balances in integer fils. Booking and payment writes use SQLite transactions.
- Rental delivery and return, and completion checks for cleared balances.
- Staff sign-in, administrator account management, and a read-only rental schedule for warehouse staff.
- Confirmed booking edits, rescheduling, postponement, cancellation, and booking action history.

## Scope and source decisions

The BRD v4.0 provides the business baseline. The supplied FSD v1.0 and workflow document inform the booking screen behavior. They refer to later BRD and FSD versions that were absent from the attachments. This increment uses the documented draft and payment behavior for the four booking types and leaves any unresolved business rules open. The supplied HTML prototype provided reference interactions, the logo, and embedded fonts.

Customer accounts and automated cancellation credit or refunds, stock control for product sales, warehouse tasks, commission reporting, contracts, public site, and WhatsApp integration remain future work. Rental items and sale products are currently entered as text.

## Occasion types

In **الإعدادات → أنواع المناسبات**, add a name to make it available in the event booking form. Only an administrator account can change the list.

## First rollout

Create the first administrator in the target database using an interactive terminal. The password is entered privately.

```sh
python3 server.py --create-admin ADMIN_USERNAME
python3 server.py
```

The administrator can add and disable accounts in **الإعدادات → المستخدمون**. Staff work with bookings across both branches. Warehouse users see only the active rental schedule and its items. Access from outside the machine should use a private TLS endpoint. The cloud demo contains sample records and opens with a role picker.

Cancellation keeps payment records and excludes the booking from outstanding balances. Staff must reconcile cancellations with payments manually until customer credit and refunds are implemented. Production hosting and scheduled backups still need configuration.

Create a consistent backup while the server runs with `python3 backup.py data/bookings.sqlite3 PATH_TO_NEW_BACKUP`. Store the backup privately. Test a restore by starting a separate loopback instance on another port with `--db PATH_TO_RESTORE_COPY`. Keep production and demo databases separate.

## Rental inventory and daily cash

- **المخزون** stores rental items by location and quantity. A newly confirmed rental needs at least one inventory line. Historical free-text rentals are preserved and can be linked by editing them. Conflict checks cover structured lines only. The confirmation screen warns when the peak overlap plus the requested quantity exceeds stock. Staff can explicitly proceed. Cancelled, undated postponed, and returned rentals release their allocations.
- **الصندوق اليومي** groups recorded payments and standalone receipts and expenses by branch, date, and payment method. The booking branch is the default cashbox and staff may select another. Closing locks new movements and payments for that branch/date, captures a snapshot, and records the responsible user. Only administrators can reopen a closed day with a reason. Existing payments inherit their booking's branch at migration because earlier versions did not record the payment branch. New payments retain their selected branch even if the booking changes branches.
- Payment entries in this increment are recorded as confirmed. Pending electronic verification, cancellation credits and refunds, and supplier settlement are separate workflows yet to be implemented.

## Deployment files

See [the Arabic deployment guide](deploy/README.ar.md) for the Linux systemd service,
HTTPS reverse-proxy example, and daily verified backup timer scheduled for 02:30 Asia/Amman.
The deployment service uses its own data directory and never starts in demo mode.
