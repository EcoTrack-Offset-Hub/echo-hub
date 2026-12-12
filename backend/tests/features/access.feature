@FR-108
Feature: Company data and administrator boundaries
  Scenario Outline: Deny requests outside the signed-in company role
    Given a signed-in company user
    When the user requests "<path>"
    Then the API status is 403

    Examples:
      | path                            |
      | /api/emissions?companyId=bdd-b  |
      | /api/admin/factors              |

  Scenario: No identity supplied by an untrusted caller is sufficient
    Given an unauthenticated caller
    When the user requests "/api/admin/factors"
    Then the API status is 401
