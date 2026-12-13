using TypeSpec.Http;
using TypeSpec.OpenAPI;

namespace Slotly;

model Slot {
  startsAt: utcDateTime;
  endsAt: utcDateTime;
}

model Availability {
  timeZone: "Europe/Moscow";
  windowStartDate: plainDate;
  windowEndDate: plainDate;
  slots: Slot[];
}

@error
model InvalidSlotsRequest {
  @statusCode status: 400;
  @body error: ApiError;
}

@error
model EventTypeNotFound {
  @statusCode status: 404;
  @body error: ApiError;
}

@route("/api/slots")
@get
@operationId("listSlots")
op listSlots(@query eventTypeId: Id): Availability | InvalidSlotsRequest | EventTypeNotFound | InternalError;
