import { NextRequest, NextResponse } from "next/server";
export function middleware(req: NextRequest) {
  const pass = process.env.STUDY_PASSWORD;
  if (
    pass &&
    req.headers.get("authorization") !== "Basic " + btoa("study:" + pass)
  )
    return new NextResponse("需要登录", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="Study Hub"' },
    });
  return NextResponse.next();
}
