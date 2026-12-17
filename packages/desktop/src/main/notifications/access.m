#import <CoreLocation/CoreLocation.h>
#import <UserNotifications/UserNotifications.h>

// Called only on an ffi worker. Never wait for UserNotifications on Electron's main thread.
static BOOL waitFor(dispatch_semaphore_t done, int seconds) {
  return dispatch_semaphore_wait(done, dispatch_time(DISPATCH_TIME_NOW, seconds * NSEC_PER_SEC)) == 0;
}

int locationAccess(void) {
  @autoreleasepool {
    return [CLLocationManager authorizationStatus];
  }
}

int notificationAccess(void) {
  @autoreleasepool {
    dispatch_semaphore_t done = dispatch_semaphore_create(0);
    __block int status = -1;
    [[UNUserNotificationCenter currentNotificationCenter] getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings *settings) {
      status = settings.authorizationStatus;
      dispatch_semaphore_signal(done);
    }];
    return waitFor(done, 3) ? status : -1;
  }
}

int authorizeNotifications(void) {
  @autoreleasepool {
    dispatch_semaphore_t done = dispatch_semaphore_create(0);
    __block BOOL allowed = NO;
    [[UNUserNotificationCenter currentNotificationCenter]
        requestAuthorizationWithOptions:UNAuthorizationOptionAlert | UNAuthorizationOptionSound | UNAuthorizationOptionBadge
        completionHandler:^(BOOL granted, NSError *error) {
          allowed = granted;
          dispatch_semaphore_signal(done);
        }];
    return waitFor(done, 60) && allowed;
  }
}

int delivered(const char *identifier) {
  @autoreleasepool {
    NSString *target = [NSString stringWithUTF8String:identifier];
    dispatch_semaphore_t done = dispatch_semaphore_create(0);
    __block BOOL found = NO;
    [[UNUserNotificationCenter currentNotificationCenter] getDeliveredNotificationsWithCompletionHandler:^(NSArray<UNNotification *> *items) {
      for (UNNotification *item in items) {
        if ([item.request.identifier isEqualToString:target]) {
          found = YES;
          break;
        }
      }
      dispatch_semaphore_signal(done);
    }];
    return waitFor(done, 2) && found;
  }
}
