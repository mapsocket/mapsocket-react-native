#import "RNMapSocket.h"

#if __has_include(<MapSocketReactNative/MapSocketReactNative-Swift.h>)
#import <MapSocketReactNative/MapSocketReactNative-Swift.h>
#else
#import "MapSocketReactNative-Swift.h"
#endif

/// Bridges RN's reject block to the Swift side's (code, message, userInfo) callback. JS sees `error.code` and
/// `error.userInfo = { status, code, message, retryAfter }`.
static void (^MSReject(RCTPromiseRejectBlock reject))(NSString *, NSString *, NSDictionary *)
{
  return ^(NSString *code, NSString *message, NSDictionary *info) {
    NSInteger status = [info[@"status"] respondsToSelector:@selector(integerValue)] ? [info[@"status"] integerValue] : 0;
    reject(code, message, [NSError errorWithDomain:@"MapSocket" code:status userInfo:info]);
  };
}

@implementation RNMapSocket {
  MapSocketRNImpl *_impl;
  BOOL _hasListeners;
}

RCT_EXPORT_MODULE(RNMapSocket)

+ (BOOL)requiresMainQueueSetup
{
  return YES;
}

// CoreLocation wants its manager on the main thread; every SDK network call is async anyway.
- (dispatch_queue_t)methodQueue
{
  return dispatch_get_main_queue();
}

- (instancetype)init
{
  if (self = [super init]) {
    _impl = [MapSocketRNImpl new];
    __weak RNMapSocket *weakSelf = self;
    _impl.onEvent = ^(NSString *name, NSString *json) {
      RNMapSocket *strongSelf = weakSelf;
      if (strongSelf != nil && strongSelf->_hasListeners) {
        [strongSelf sendEventWithName:name body:@{@"data" : json}];
      }
    };
  }
  return self;
}

- (NSArray<NSString *> *)supportedEvents
{
  return @[ MapSocketRNImpl.eventsName, MapSocketRNImpl.locationName, MapSocketRNImpl.errorName ];
}

- (void)startObserving
{
  _hasListeners = YES;
  [_impl startObserving];
}

- (void)stopObserving
{
  _hasListeners = NO;
  [_impl stopObserving];
}

- (void)invalidate
{
  [_impl stopObserving];
  [super invalidate];
}

RCT_EXPORT_METHOD(initializeSdk:(NSString *)publishableKey
                  optionsJson:(NSString *)optionsJson
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl initialize:publishableKey optionsJson:optionsJson resolve:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(setUserId:(NSString *_Nullable)userId
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl setUserId:userId resolve:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(getUserId:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl getUserId:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(setDescription:(NSString *_Nullable)description
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl setDescription:description resolve:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(setMetadata:(NSString *_Nullable)metadataJson
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl setMetadata:metadataJson resolve:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(requestPermissions:(BOOL)background
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl requestPermissions:background resolve:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(getPermissionStatus:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl getPermissionStatus:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(trackOnce:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl trackOnce:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(startTracking:(NSString *)optionsJson
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl startTracking:optionsJson resolve:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(stopTracking:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl stopTracking:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(isTracking:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl isTracking:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(getContext:(double)latitude
                  longitude:(double)longitude
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl getContext:latitude longitude:longitude resolve:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(searchPlaces:(double)latitude
                  longitude:(double)longitude
                  optionsJson:(NSString *)optionsJson
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl searchPlaces:latitude longitude:longitude optionsJson:optionsJson resolve:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(getElevation:(NSString *)pointsJson
                  units:(NSString *)units
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl getElevation:pointsJson units:units resolve:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(getElevationProfile:(NSString *)requestJson
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl getElevationProfile:requestJson resolve:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(searchGeofences:(double)latitude
                  longitude:(double)longitude
                  optionsJson:(NSString *)optionsJson
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl searchGeofences:latitude longitude:longitude optionsJson:optionsJson resolve:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(checkPoints:(NSString *)pointsJson
                  tag:(NSString *_Nullable)tag
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl checkPoints:pointsJson tag:tag resolve:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(checkGeofence:(NSString *)tag
                  externalId:(NSString *)externalId
                  latitude:(double)latitude
                  longitude:(double)longitude
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl checkGeofence:tag externalId:externalId latitude:latitude longitude:longitude resolve:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(startTrip:(NSString *)optionsJson
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl startTrip:optionsJson resolve:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(updateTrip:(NSString *)updateJson
                  tripId:(NSString *_Nullable)tripId
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl updateTrip:updateJson tripId:tripId resolve:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(completeTrip:(NSString *_Nullable)tripId
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl completeTrip:tripId resolve:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(cancelTrip:(NSString *_Nullable)tripId
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl cancelTrip:tripId resolve:resolve reject:MSReject(reject)];
}

RCT_EXPORT_METHOD(getActiveTripId:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [_impl getActiveTripId:resolve reject:MSReject(reject)];
}

#ifdef RCT_NEW_ARCH_ENABLED
- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeMapSocketSpecJSI>(params);
}
#endif

@end
