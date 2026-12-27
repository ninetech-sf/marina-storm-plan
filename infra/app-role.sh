#!/bin/bash
# Gives one environment's role only what app-role.json lists.
#   infra/app-role.sh preview          apply (takes up to 15 minutes to reach every server)
#   infra/app-role.sh preview --undo   put back the role Amplify created
set -euo pipefail
cd "$(dirname "$0")/.."
env=${1:?environment name}
wide=arn:aws:iam::aws:policy/PowerUserAccess
app=marina-storm-plan
arn=$(aws amplifygen3 env get --env "$env" --query EnvironmentRoleArn --output text)
role=${arn##*/}

if [ "${2:-}" = --undo ]; then
  aws iam attach-role-policy --role-name "$role" --policy-arn "$wide"
  aws iam delete-role-policy --role-name "$role" --policy-name holdfast
else
  policy=$(sed -e "s/ACCOUNT/$(cut -d: -f5 <<<"$arn")/; s/REGION/$(aws configure get region)/; s/APP/$app/; s/ENVIRONMENT/$env/" infra/app-role.json)
  aws iam put-role-policy --role-name "$role" --policy-name holdfast --policy-document "$policy"
  aws iam detach-role-policy --role-name "$role" --policy-arn "$wide"
fi
aws iam list-attached-role-policies --role-name "$role" --query 'AttachedPolicies[].PolicyName'
aws iam list-role-policies --role-name "$role" --query PolicyNames
