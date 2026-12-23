# Travel Manager

A family's shared record of its trips: who flies where and when, where they stay, and which country each person was in.

## Language

### People

**Passenger**:
A person who travels, known by a unique name in one list common to all Users. Two people with the same first name need different Passenger names.
_Avoid_: Pax, traveller, guest, member

**User**:
Someone who can sign in. A User is not a Passenger, even when both are the same person.
_Avoid_: Account, member, passenger

### Sharing

**Owner**:
The User a Trip belongs to, and the only one who can rename, merge, delete or share it.
_Avoid_: Creator, admin

**Share**:
An Owner's grant that lets another User co-edit the flights, trains and hotels of one Trip, or of all the Owner's Trips. There is no view-only Share.
_Avoid_: Permission, invitation, access

### Travel

**Trip**:
A named set of flights, trains and hotel stays that belong together.
_Avoid_: Journey, booking, itinerary

**Train**:
One ride of a Passenger in one train, from the station where they get on to the one where they get off.
_Avoid_: Rail, leg, ride

**Connection**:
Two or more flights, or two or more Trains, that a Passenger takes one after the other on a route that does not return to its starting point. Never a mix of both. Flights: under the same PNR, each leaving within 24 hours from the airport where the previous one landed. Trains: under the same booking reference or all without one, each leaving within 4 hours from a station within 10 km of where the previous one arrived.
_Avoid_: Connecting group, layover, stopover

**Layover**:
The wait between two consecutive flights or Trains of a Connection.
_Avoid_: Stop, transfer, connection

**Country Day**:
A calendar day credited to the one country where a Passenger ends it. A Passenger in the air or on a Train at midnight ends the day in the country they departed from. Days before the first flight or Train count for its departure country, and days after the last one for its arrival country until 31 December, future days included.
_Avoid_: Travel day, stay, presence
