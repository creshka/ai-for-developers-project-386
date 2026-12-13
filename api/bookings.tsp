using TypeSpec.Http;
using TypeSpec.OpenAPI;

namespace Slotly;

model NewBooking {
  eventTypeId: Id;
  startsAt: utcDateTime;
  @pattern("\\S") guestName: string;
  @format("email") guestEmail: string;
  comment?: string;
}

model Booking {
  id: Id;
  ...NewBooking;
  endsAt: utcDateTime;
}

@error
model SlotConflict {
  @statusCode status: 409;
  @body error: {
    code: "SLOT_CONFLICT";
    message: string;
  };
}

@route("/api/bookings")
@post
@operationId("createBooking")
op createBooking(@body input: NewBooking): {
  @statusCode status: 201;
  @body created: Booking;
} | BadRequest | EventTypeNotFound | SlotConflict | InternalError;

@route("/api/bookings")
@get
@operationId("listBookings")
op listBookings(): Booking[] | InternalError;
