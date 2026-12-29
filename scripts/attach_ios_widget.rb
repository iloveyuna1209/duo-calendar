#!/usr/bin/env ruby
# Automatically attaches VisionCutoutPlugin.swift (to Runner) and the
# DuoCalendarWidget WidgetKit Extension target into app/ios/Runner.xcodeproj
# during Codemagic macOS builds — zero Mac required locally!

require 'xcodeproj'
require 'fileutils'

IOS_DIR = File.expand_path('../app/ios', __dir__)
PROJ_PATH = File.join(IOS_DIR, 'Runner.xcodeproj')
WIDGET_NAME = 'DuoCalendarWidget'
WIDGET_BUNDLE_ID = ENV.fetch('IOS_WIDGET_BUNDLE_ID', 'com.duocalendar.app.DuoCalendarWidget')
MAIN_BUNDLE_ID = ENV.fetch('IOS_BUNDLE_ID', 'com.duocalendar.app')
DISABLE_SIGNING = ENV['DISABLE_CODE_SIGNING'] == 'true'

# 1. Inject SUPABASE_URL & SUPABASE_ANON_KEY into Widget Info.plist
widget_plist_path = File.join(IOS_DIR, WIDGET_NAME, 'Info.plist')
if File.exist?(widget_plist_path)
  plist_content = File.read(widget_plist_path)
  plist_content.gsub!('__SUPABASE_URL__', ENV.fetch('SUPABASE_URL', ''))
  plist_content.gsub!('__SUPABASE_ANON_KEY__', ENV.fetch('SUPABASE_ANON_KEY', ''))
  File.write(widget_plist_path, plist_content)
  puts "[attach_ios_widget] Injected Supabase config into #{WIDGET_NAME}/Info.plist"
end

# 2. Ensure Podfile targets iOS 17.0+ if present
podfile_path = File.join(IOS_DIR, 'Podfile')
if File.exist?(podfile_path)
  podfile = File.read(podfile_path)
  podfile.gsub!(/#?\s*platform :ios,\s*'[\d.]+'/, "platform :ios, '17.0'")
  File.write(podfile_path, podfile)
  puts "[attach_ios_widget] Updated Podfile minimum iOS version to 17.0"
end

project = Xcodeproj::Project.open(PROJ_PATH)
runner_target = project.targets.find { |t| t.name == 'Runner' }
raise 'Runner target not found in Runner.xcodeproj' unless runner_target

# 3. Ensure VisionCutoutPlugin.swift is compiled in Runner target
runner_group = project.main_group.find_subpath('Runner', true)
vision_rel = 'VisionCutoutPlugin.swift'
vision_file_ref = runner_group.files.find { |f| f.path == vision_rel } || runner_group.new_file(vision_rel)
unless runner_target.source_build_phase.files_references.include?(vision_file_ref)
  runner_target.source_build_phase.add_file_reference(vision_file_ref)
  puts "[attach_ios_widget] Added VisionCutoutPlugin.swift to Runner target"
end

# Bump Runner target settings
runner_target.build_configurations.each do |config|
  config.build_settings['PRODUCT_BUNDLE_IDENTIFIER'] = MAIN_BUNDLE_ID
  config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '17.0'
  if DISABLE_SIGNING
    config.build_settings['CODE_SIGNING_ALLOWED'] = 'NO'
    config.build_settings['CODE_SIGNING_REQUIRED'] = 'NO'
    config.build_settings['CODE_SIGN_IDENTITY'] = ''
    config.build_settings['DEVELOPMENT_TEAM'] = ''
  end
end

# 4. Create or reuse DuoCalendarWidget App Extension target
widget_target = project.targets.find { |t| t.name == WIDGET_NAME }
unless widget_target
  widget_target = project.new_target(:app_extension, WIDGET_NAME, :ios, '17.0')
  widget_target.add_system_framework(['WidgetKit', 'SwiftUI'])
  puts "[attach_ios_widget] Created #{WIDGET_NAME} app_extension target"
end

widget_group = project.main_group.find_subpath(WIDGET_NAME, true)
widget_group.set_source_tree('<group>')
widget_group.set_path(WIDGET_NAME)

swift_files = Dir.glob(File.join(IOS_DIR, WIDGET_NAME, '**', '*.swift')).sort
swift_files.each do |abs_path|
  rel_path = abs_path.sub("#{File.join(IOS_DIR, WIDGET_NAME)}/", '')
  file_ref = widget_group.files.find { |f| f.path == rel_path } || widget_group.new_file(rel_path)
  unless widget_target.source_build_phase.files_references.include?(file_ref)
    widget_target.source_build_phase.add_file_reference(file_ref)
  end
end

plist_ref = widget_group.files.find { |f| f.path == 'Info.plist' } || widget_group.new_file('Info.plist')
_ = plist_ref

widget_target.build_configurations.each do |config|
  config.build_settings['PRODUCT_NAME'] = '$(TARGET_NAME)'
  config.build_settings['PRODUCT_BUNDLE_IDENTIFIER'] = WIDGET_BUNDLE_ID
  config.build_settings['INFOPLIST_FILE'] = "#{WIDGET_NAME}/Info.plist"
  config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '17.0'
  config.build_settings['SWIFT_VERSION'] = '5.0'
  config.build_settings['TARGETED_DEVICE_FAMILY'] = '1,2'
  config.build_settings['MARKETING_VERSION'] = '1.0.0'
  config.build_settings['CURRENT_PROJECT_VERSION'] = '1'
  config.build_settings['GENERATE_INFOPLIST_FILE'] = 'NO'
  config.build_settings['SKIP_INSTALL'] = 'YES'
  config.build_settings['APPLICATION_EXTENSION_API_ONLY'] = 'YES'
  config.build_settings['LD_RUNPATH_SEARCH_PATHS'] = [
    '$(inherited)',
    '@executable_path/Frameworks',
    '@executable_path/../../Frameworks'
  ]
  if DISABLE_SIGNING
    config.build_settings['CODE_SIGNING_ALLOWED'] = 'NO'
    config.build_settings['CODE_SIGNING_REQUIRED'] = 'NO'
    config.build_settings['CODE_SIGN_IDENTITY'] = ''
    config.build_settings['DEVELOPMENT_TEAM'] = ''
  end
end

# 5. Add dependency & Embed App Extensions copy phase inside Runner target
unless runner_target.dependencies.any? { |d| d.target == widget_target }
  runner_target.add_dependency(widget_target)
end

embed_phase = runner_target.copy_files_build_phases.find { |p| p.name == 'Embed App Extensions' }
unless embed_phase
  embed_phase = runner_target.new_copy_files_build_phase('Embed App Extensions')
  embed_phase.dst_subfolder_spec = '13' # PlugIns
end

product_ref = widget_target.product_reference
unless embed_phase.files_references.include?(product_ref)
  build_file = embed_phase.add_file_reference(product_ref)
  build_file.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
end

# CRITICAL (Xcode 15+): Embed App Extensions MUST run BEFORE "Thin Binary"
# to prevent circular dependency: ProcessInfoPlistFile -> Copy .appex -> Thin Binary -> ProcessInfoPlistFile
if runner_target.build_phases.any? { |p| p.respond_to?(:name) && p.name == 'Thin Binary' }
  runner_target.build_phases.delete(embed_phase)
  thin_idx = runner_target.build_phases.index { |p| p.respond_to?(:name) && p.name == 'Thin Binary' }
  runner_target.build_phases.insert(thin_idx, embed_phase)
  puts "[attach_ios_widget] Positioned 'Embed App Extensions' before 'Thin Binary' (index #{thin_idx})"
end

project.save
puts "[attach_ios_widget] Successfully updated Runner.xcodeproj with #{swift_files.length} widget Swift files."
