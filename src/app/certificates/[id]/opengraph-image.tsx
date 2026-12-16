import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { courseById } from "@/lib/learn/catalog";
import { certificateById } from "@/lib/learn/certificates";

/*
 * The picture shown when a shared certificate's link is posted (LinkedIn,
 * a group chat): the name and the course. An unshared certificate's picture
 * gives nothing away.
 */

export const alt = "A course certificate";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const cert = await certificateById((await params).id);
  const course = cert?.shared ? courseById(cert.courseId) : null;
  const name = cert && course ? cert.name : null;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#efe9da",
        fontFamily: "serif",
      }}
    >
      <div
        style={{
          width: 1100,
          height: 530,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 18,
          background: "#fffdf7",
          border: "3px solid #d8cfb8",
          outline: "10px solid #fffdf7",
          borderRadius: 24,
          color: "#201f24",
          textAlign: "center",
          padding: "0 60px",
        }}
      >
        <div
          style={{
            fontSize: 28,
            color: "#6b6a72",
            fontFamily: "sans-serif",
            fontWeight: 700,
          }}
        >
          Certificate of completion
        </div>
        {name && course ? (
          <>
            <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.1 }}>
              {name}
            </div>
            <div style={{ fontSize: 30, color: "#6b6a72" }}>
              finished the course
            </div>
            <div style={{ fontSize: 50, fontStyle: "italic" }}>
              {course.title}
            </div>
          </>
        ) : (
          <div style={{ fontSize: 60, fontWeight: 700 }}>A finished course</div>
        )}
      </div>
    </div>,
    size,
  );
}
