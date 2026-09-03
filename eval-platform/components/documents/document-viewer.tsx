"use client"

interface Props {
  fileUrl: string
  mimeType: string | null
  fileName: string
}

export function DocumentViewer({ fileUrl, mimeType, fileName }: Props) {
  const isPdf = (mimeType ?? "").includes("pdf")
  const isImage = (mimeType ?? "").startsWith("image/")

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-3 py-2 border-b bg-gray-50 shrink-0">
        <span className="text-xs text-gray-600 truncate max-w-[240px]" title={fileName}>
          {fileName}
        </span>
        <a
          href={fileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-blue-600 hover:underline shrink-0 ml-2"
        >
          Open in new tab ↗
        </a>
      </div>
      <div className="flex-1 overflow-hidden">
        {isPdf && (
          <iframe
            src={fileUrl}
            className="w-full h-full border-0"
            title={fileName}
          />
        )}
        {isImage && (
          <div className="h-full overflow-auto p-4 bg-gray-100">
            <img src={fileUrl} alt={fileName} className="max-w-full mx-auto" />
          </div>
        )}
        {!isPdf && !isImage && (
          <div className="flex items-center justify-center h-full text-sm text-gray-400">
            Preview not available.{" "}
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-1 text-blue-600 hover:underline"
            >
              Download file
            </a>
          </div>
        )}
      </div>
    </div>
  )
}
