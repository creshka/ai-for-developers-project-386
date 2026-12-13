import "@typespec/http";
import "@typespec/openapi";
import "./catalog.tsp";
import "./slots.tsp";
import "./bookings.tsp";

using TypeSpec.Http;

@service(#{ title: "Slotly" })
namespace Slotly;

@format("uuid")
scalar Id extends string;

model ApiError {
  code: string;
  message: string;
  field?: string;
}

@error
model InternalError {
  @statusCode status: 500;
  @body error: ApiError;
}

@error
model BadRequest {
  @statusCode status: 400;
  @body error: ApiError;
}
