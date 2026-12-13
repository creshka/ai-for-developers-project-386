using TypeSpec.Http;
using TypeSpec.OpenAPI;

namespace Slotly;

model NewEventType {
  @pattern("\\S") title: string;
  @pattern("\\S") description: string;
  durationMinutes: 15 | 30 | 45 | 60 | 75 | 90 | 105 | 120;
}

model EventType {
  id: Id;
  ...NewEventType;
}

@route("/api/event-types")
@get
@operationId("listEventTypes")
op listEventTypes(): EventType[] | InternalError;

@route("/api/event-types")
@post
@operationId("createEventType")
op createEventType(@body input: NewEventType): {
  @statusCode status: 201;
  @body created: EventType;
} | BadRequest | InternalError;
