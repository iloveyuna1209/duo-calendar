import Flutter
import UIKit
import Vision
import CoreImage

/// On-device foreground cutout bridge using Apple Vision (iOS 17+).
/// Keeps zero ML weights in the app bundle and runs on Apple Neural Engine.
public final class VisionCutoutPlugin: NSObject, FlutterPlugin {
  private let ciContext = CIContext(options: nil)

  public static func register(with registrar: FlutterPluginRegistrar) {
    let channel = FlutterMethodChannel(
      name: "com.duocalendar.app/subject_cutout",
      binaryMessenger: registrar.messenger()
    )
    let instance = VisionCutoutPlugin()
    registrar.addMethodCallDelegate(instance, channel: channel)
  }

  public func handle(_ call: FlutterMethodCall, result: @escaping FlutterResult) {
    guard call.method == "extractForeground" else {
      result(FlutterMethodNotImplemented)
      return
    }

    guard #available(iOS 17.0, *) else {
      result(FlutterError(code: "UNSUPPORTED_OS", message: "Requires iOS 17+", details: nil))
      return
    }

    guard
      let args = call.arguments as? [String: Any],
      let typedData = args["imageBytes"] as? FlutterStandardTypedData,
      let uiImage = UIImage(data: typedData.data),
      let cgImage = uiImage.cgImage
    else {
      result(FlutterError(code: "INVALID_ARGS", message: "Missing valid imageBytes", details: nil))
      return
    }

    DispatchQueue.global(qos: .userInitiated).async { [weak self] in
      guard let self = self else { return }
      do {
        let pngData = try self.performCutout(cgImage: cgImage)
        DispatchQueue.main.async {
          result(FlutterStandardTypedData(bytes: pngData))
        }
      } catch {
        DispatchQueue.main.async {
          result(FlutterError(code: "VISION_FAILED", message: error.localizedDescription, details: nil))
        }
      }
    }
  }

  @available(iOS 17.0, *)
  private func performCutout(cgImage: CGImage) throws -> Data {
    let request = VNGenerateForegroundInstanceMaskRequest()
    let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
    try handler.perform([request])

    guard let observation = request.results?.first else {
      throw NSError(domain: "VisionCutout", code: 1, userInfo: [NSLocalizedDescriptionKey: "No foreground subject detected"])
    }

    let maskedBuffer = try observation.generateMaskedImage(
      ofInstances: observation.allInstances,
      from: handler,
      croppedToInstancesExtent: true
    )

    let ciImage = CIImage(cvPixelBuffer: maskedBuffer)
    guard let outCg = ciContext.createCGImage(ciImage, from: ciImage.extent) else {
      throw NSError(domain: "VisionCutout", code: 2, userInfo: [NSLocalizedDescriptionKey: "Failed to render masked CGImage"])
    }

    let outImage = UIImage(cgImage: outCg)
    guard let pngData = outImage.pngData() else {
      throw NSError(domain: "VisionCutout", code: 3, userInfo: [NSLocalizedDescriptionKey: "PNG encoding failed"])
    }
    return pngData
  }
}
