// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title HashStamp
/// @notice Timestamp a file hash onchain without uploading the file.
/// @dev File is hashed client-side (SHA-256). Only the hash + label are stored.
contract HashStamp {
    struct Stamp {
        bytes32 fileHash;
        string label;
        address stamper;
        uint64 stampedAt;
    }

    Stamp[] private _stamps;

    /// hash => stamp ids that registered this hash
    mapping(bytes32 => uint256[]) private _idsByHash;

    /// address => stamp ids by that wallet
    mapping(address => uint256[]) private _idsByStamper;

    event Stamped(
        uint256 indexed id,
        bytes32 indexed fileHash,
        address indexed stamper,
        string label,
        uint64 stampedAt
    );

    error EmptyHash();
    error InvalidId();

    /// @notice Register a SHA-256 file hash with an optional human label.
    function stamp(bytes32 fileHash, string calldata label) external returns (uint256 id) {
        if (fileHash == bytes32(0)) revert EmptyHash();

        id = _stamps.length;
        uint64 ts = uint64(block.timestamp);

        _stamps.push(Stamp({
            fileHash: fileHash,
            label: label,
            stamper: msg.sender,
            stampedAt: ts
        }));

        _idsByHash[fileHash].push(id);
        _idsByStamper[msg.sender].push(id);

        emit Stamped(id, fileHash, msg.sender, label, ts);
    }

    function totalStamps() external view returns (uint256) {
        return _stamps.length;
    }

    function getStamp(uint256 id)
        external
        view
        returns (bytes32 fileHash, string memory label, address stamper, uint64 stampedAt)
    {
        if (id >= _stamps.length) revert InvalidId();
        Stamp storage s = _stamps[id];
        return (s.fileHash, s.label, s.stamper, s.stampedAt);
    }

    function countByHash(bytes32 fileHash) external view returns (uint256) {
        return _idsByHash[fileHash].length;
    }

    function idsByHash(bytes32 fileHash) external view returns (uint256[] memory) {
        return _idsByHash[fileHash];
    }

    function idsByStamper(address who) external view returns (uint256[] memory) {
        return _idsByStamper[who];
    }

    /// @notice Earliest stamp for a hash (id 0-based among registrations). Returns empty if none.
    function firstStamp(bytes32 fileHash)
        external
        view
        returns (bool found, uint256 id, address stamper, uint64 stampedAt, string memory label)
    {
        uint256[] storage ids = _idsByHash[fileHash];
        if (ids.length == 0) {
            return (false, 0, address(0), 0, "");
        }
        id = ids[0];
        Stamp storage s = _stamps[id];
        return (true, id, s.stamper, s.stampedAt, s.label);
    }
}
