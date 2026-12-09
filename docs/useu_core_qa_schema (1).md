# `useu_core_` [qa] Database — Collection Schemas

Inferred field types based on the last 50 documents per collection (sorted by `_id` descending). Empty collections had 0 documents to sample.

---

## gates

| Field           | Type    |
| --------------- | ------- |
| `_id`           | object  |
| `name`          | string  |
| `description`   | string  |
| `organization`  | object  |
| `site`          | object  |
| `createdBy`     | string  |
| `status`        | boolean |
| `integration`   | boolean |
| `parentStatus`  | boolean |
| `updatedBy`     | string  |
| `schemaVersion` | number  |
| `_version`      | number  |
| `meta`          | array   |
| `createdAt`     | object  |
| `updatedAt`     | object  |
| `__v`           | number  |

_(based on last 50 docs)_

---

## tags

| Field       | Type   |
| ----------- | ------ |
| `_id`       | object |
| `label`     | string |
| `type`      | string |
| `createdAt` | object |
| `updatedAt` | object |
| `__v`       | number |
| `parent`    | string |

_(based on last 23 docs)_

---

## device_models

_(empty collection — 0 docs)_

---

## sites

| Field                               | Type    |
| ----------------------------------- | ------- |
| `_id`                               | object  |
| `name`                              | string  |
| `visitorEnable`                     | boolean |
| `description`                       | string  |
| `organization`                      | object  |
| `tags`                              | array   |
| `createdBy`                         | string  |
| `status`                            | boolean |
| `irongateIntegration`               | boolean |
| `signinAppIntegration`              | boolean |
| `consolidate_check_in`              | boolean |
| `timezone`                          | string  |
| `updatedBy`                         | string  |
| `schemaVersion`                     | number  |
| `automaticEmergencyShutOffOverride` | boolean |
| `_version`                          | number  |
| `automaticQrGenerate`               | boolean |
| `checkisSignInBlocked`              | boolean |
| `triggerEvacFromVanguard`           | boolean |
| `triggerEvacFromIrongate`           | boolean |
| `hammertech_legibleKey_customfield` | boolean |
| `meta`                              | array   |
| `createdAt`                         | object  |
| `updatedAt`                         | object  |
| `__v`                               | number  |
| `alternateName`                     | string  |
| `automaticEmergencyShutOffTime`     | number  |
| `location`                          | object  |

_(based on last 50 docs)_

---

## groups

| Field          | Type   |
| -------------- | ------ |
| `_id`          | object |
| `name`         | string |
| `kind`         | string |
| `include`      | string |
| `organization` | object |
| `createdBy`    | string |
| `updatedBy`    | string |
| `meta`         | array  |
| `createdAt`    | object |
| `updatedAt`    | object |
| `_version`     | number |
| `key`          | string |
| `description`  | string |

_(based on last 50 docs)_

---

## organizations

| Field           | Type   |
| --------------- | ------ |
| `_id`           | object |
| `name`          | string |
| `ticker`        | string |
| `tenant`        | string |
| `branding`      | object |
| `createdBy`     | string |
| `updatedBy`     | string |
| `schemaVersion` | number |
| `_version`      | number |
| `meta`          | array  |
| `createdAt`     | object |
| `updatedAt`     | object |
| `__v`           | number |
| `description`   | string |

_(based on last 50 docs)_

---

## pairs

| Field          | Type    |
| -------------- | ------- |
| `_id`          | object  |
| `organization` | object  |
| `site`         | object  |
| `entry`        | object  |
| `exit`         | object  |
| `gate`         | object  |
| `entryLabel`   | string  |
| `exitLabel`    | string  |
| `ACL`          | array   |
| `createdBy`    | string  |
| `active`       | boolean |
| `parentStatus` | boolean |
| `updatedBy`    | string  |
| `meta`         | array   |
| `skipSync`     | boolean |
| `doorProfile`  | string  |
| `legacy`       | boolean |
| `systemACL`    | array   |
| `createdAt`    | object  |
| `updatedAt`    | object  |
| `_version`     | number  |
| `device`       | object  |
| `ovpnRef`      | string  |
| `rmsRef`       | string  |
| `rpiClientId`  | string  |

_(based on last 50 docs)_

---

## things

| Field        | Type   |
| ------------ | ------ |
| `_id`        | object |
| `name`       | string |
| `batchCode`  | string |
| `serialNo`   | string |
| `status`     | string |
| `createdBy`  | string |
| `updatedBy`  | string |
| `attributes` | array  |
| `_version`   | number |
| `createdAt`  | object |
| `updatedAt`  | object |

_(based on last 50 docs)_

---

## devices

| Field                  | Type    |
| ---------------------- | ------- |
| `_id`                  | object  |
| `name`                 | string  |
| `kind`                 | string  |
| `brand`                | string  |
| `serialNo`             | string  |
| `organization`         | object  |
| `paired`               | array   |
| `status`               | boolean |
| `createdBy`            | string  |
| `updatedBy`            | string  |
| `schemaVersion`        | number  |
| `_version`             | number  |
| `supportedAccessTypes` | array   |
| `meta`                 | array   |
| `createdAt`            | object  |
| `updatedAt`            | object  |
| `__v`                  | number  |
| `accessControllerIp`   | string  |
| `doorProfile`          | string  |
| `thingName`            | string  |

_(based on last 50 docs)_

---

## hardwares

_(empty collection — 0 docs)_

---

## certificatepolicies

_(empty collection — 0 docs)_

---

## certificates

| Field                  | Type   |
| ---------------------- | ------ |
| `_id`                  | object |
| `createdBy`            | string |
| `updatedBy`            | string |
| `status`               | string |
| `thing`                | object |
| `createdAt`            | object |
| `updatedAt`            | object |
| `_version`             | number |
| `certificateArn`       | string |
| `name`                 | string |
| `certificateZipKey`    | string |
| `deviceCertificateUrl` | string |
| `privateKeyUrl`        | string |

_(based on last 50 docs)_

---

## setups

_(empty collection — 0 docs)_

---

## policies

_(empty collection — 0 docs)_
