#import <React/RCTEventEmitter.h>

#ifdef RCT_NEW_ARCH_ENABLED
#import <RNMapSocketSpec/RNMapSocketSpec.h>

@interface RNMapSocket : RCTEventEmitter <NativeMapSocketSpec>
#else
#import <React/RCTBridgeModule.h>

@interface RNMapSocket : RCTEventEmitter <RCTBridgeModule>
#endif

@end
