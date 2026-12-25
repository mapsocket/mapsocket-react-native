require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "MapSocketReactNative"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = package["homepage"]
  s.license      = package["license"]
  s.authors      = package["author"]

  s.platforms    = { :ios => min_ios_version_supported }
  s.source       = { :git => "https://github.com/mapsocket/mapsocket-react-native.git", :tag => "v#{s.version}" }

  s.source_files = "ios/**/*.{h,m,mm,swift}"
  s.private_header_files = "ios/**/*.h"
  s.swift_version = "5.9"

  # The MapSocket iOS SDK comes from GitHub (CocoaPods trunk is read-only), so the app's Podfile must say where:
  #   pod 'MapSocket', :git => 'https://github.com/mapsocket/mapsocket-ios.git', :tag => 'v0.3.0'
  s.dependency "MapSocket", "~> 0.3.0"

  install_modules_dependencies(s)
end
