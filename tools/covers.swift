import AppKit
import PDFKit

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let books = root.appendingPathComponent("books")
let output = root.appendingPathComponent("covers")
let files = try FileManager.default.contentsOfDirectory(at: books, includingPropertiesForKeys: nil)
for file in files.sorted(by: { $0.lastPathComponent < $1.lastPathComponent }) where file.pathExtension.lowercased() == "pdf" {
    guard let document = PDFDocument(url: file), let page = document.page(at: 0) else {
        fatalError("Cannot read \(file.lastPathComponent)")
    }
    let frame = page.bounds(for: .cropBox)
    let thumbnail = page.thumbnail(of: CGSize(width: 720, height: 720 * frame.height / frame.width), for: .cropBox)
    guard let tiff = thumbnail.tiffRepresentation,
          let bitmap = NSBitmapImageRep(data: tiff),
          let jpeg = bitmap.representation(using: .jpeg, properties: [.compressionFactor: 0.88]) else {
        fatalError("Cannot render \(file.lastPathComponent)")
    }
    try jpeg.write(to: output.appendingPathComponent(file.deletingPathExtension().lastPathComponent + ".jpg"))
    print("\(file.lastPathComponent) | \(document.pageCount) | \(Int(frame.width)) x \(Int(frame.height)) | \((page.string ?? "").prefix(160))")
}
