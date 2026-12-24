# Release template. Substitute the version and SHA-256 of the universal ZIP
# and publish the resulting file in the tap under Casks/inkpaw.rb.
cask "inkpaw" do
  version "REPLACE_VERSION"
  sha256 "REPLACE_SHA256"

  url "https://github.com/Seraph-WL/InkPaw/releases/download/v#{version}/InkPaw-macOS.zip"
  name "InkPaw"
  desc "Illustrated 3D companions that type along on your desktop"
  homepage "https://github.com/Seraph-WL/InkPaw"

  depends_on macos: ">= :ventura"
  app "墨爪键盘猫.app"
end
